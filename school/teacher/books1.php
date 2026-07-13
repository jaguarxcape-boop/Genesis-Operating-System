<?php

	include_once("../connections/connection.php");	
	
	//get form variables
	$staff_id = $_POST['teacher'];
	$csession = $_POST['session'];
	
	//get all teachers in the school
	$teacher = mysql_query("SELECT staffid, concat(title, ' ', fname, ' ', IFNULL(mname, ' '),
						' ', lname) as fulname from schoolinfo.staff_tb 
						WHERE staffid = '$staff_id'");
	$row_teacher = mysql_fetch_array($teacher);
	

	  if(isset($_POST['add']))
	  {
		 $stf_session = $_POST['session'];
		 $stf_teacher = $_POST['teacher'];
		 $book_name = $_POST['book_name'];
		 $author1 =$_POST['author1'];
		 $author2 = $_POST['author2'];
		 $publisher = $_POST['publish'];
		 $year = $_POST['year'];
		 $number  = $_POST['numb'];
 		 
	 $query_check = mysql_query("SELECT * from schoolinfo.teaher_book
								WHERE staffid = '$stf_teacher' and bk_numb = '$number'") or die(mysql_error());
	
		if(mysql_num_rows($query_check) == 1)
		{
			echo $book_name . " has already been set for this teacher for this section"; exit;
		}
		else
		{
			//insert into teacher_subject table
		$insert_subject = mysql_query("insert into schoolinfo.teaher_book
									(staffid, book_name, author1, author2, bk_numb, publish, year)
									values('$stf_teacher','$book_name','$author1','$author2','$number',
									'$publisher','$year')") or die(mysql_error());
			
			//echo "insertion sucessful";
		}
		
		//echo all subject inserted
	
	  }
	  // fetch all subject assigned that session
	$subject_fetch = mysql_query("SELECT staffid, book_name, author1, year from schoolinfo.teaher_book
								WHERE staffid = '$staff_id' and collect = 0")or die(mysql_error());	
?>


<!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.0 Transitional//EN" "http://www.w3.org/TR/xhtml1/DTD/xhtml1-transitional.dtd">
<html xmlns="http://www.w3.org/1999/xhtml">
<head>
<meta http-equiv="Content-Type" content="text/html; charset=utf-8" />
<title>St Francis' -</title>


<link rel="stylesheet" type="text/css" href="../style/main.css" />
<link rel="stylesheet" type="text/css" href="../style/login_style.css" />
<link rel="stylesheet" type="text/css" href="../style/css/ui-lightness/jquery-ui-1.8.16.custom.css" />
<script type="text/javascript" src="../script/js/jquery-1.6.2.min.js" ></script>
<script type="text/javascript" src="../script/js/jquery-1.7.min.js" ></script>

<script type="text/javascript" src="../script/js/jquery-ui-1.8.16.custom.min.js" ></script>




</head>

<body>
		
		<div id="container" class=" ui-widget ui-corner-all">
        
		 
                    
                    
                  
                    <div id="content">  <!--begins  content-->
                     
                                <table border="0" id="left_first_table">
                                		
                                		<tr>
                                        
                                        		
                                                
                                                
     
                                                <td class="main_content">
                                                	
                                                    
                                                    <table class="ui-corner-all" border="0" id='mid' style="margin-top:3%;">
                                                    
                                                    		<tr class="me">
                                                    		  <td class="ui-corner-top" colspan="4" style="padding:1%;">SET SUBJECT TAUGHT BY TEACHERS IN THE TERM</td> </tr>
      
         <td colspan="4" style="color:#09C; font-weight:bold;">
			<?php echo $row_teacher['fulname'] ; ?>
            </td> </tr>
                                                             <tr>
                                                               <td colspan="4">&nbsp;</td> </tr>
         <form action="" method="post">
       <tr>
         <td width="19%" class="gred">Name of Book</td> <td colspan="3">
         
         <input type="hidden" name="teacher" value="<?php echo $staff_id;  ?>" />
         <input type="hidden" name="session" value="<?php echo $csession; ?>" />
         <input type="text" size="70" name="book_name" />
           &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;</td></tr>
    
    <tr >
    	<td  class="gred">Author 1</td>
         <td colspan="3"> <input type="text" size="70" name="author1" /></td> </tr>
         
          <tr>
    	<td  class="gred">Author 2</td>
         <td colspan="3"> <input type="text" size="70" name="author2" /></td> </tr>
         
         <tr >
    	<td  class="gred">Publisher</td>
         <td colspan="3"> <input type="text" size="70" name="publish" /></td> </tr>
         
         <tr >
    	<td  class="gred">Year published</td>
         <td colspan="3"> <input type="text" size="50" name="year" /></td> </tr>
         
         <tr>
    	<td  class="gred">Book Number</td>
         <td colspan="3"> <input type="text" size="50" name="numb" /></td> </tr>
         
          <tr >
    	<td  ></td>
         <td colspan="3"><input type='submit' class="ui-corner-all" id='send' name="add"  value='send'/></td> </tr>
         <tr id='bgg'>
    	<td  ></td>
         <td colspan="3">&nbsp;</td> </tr>
      </form>
       
      
     
	  <tr style="color:#FFF; background-color:#666; font-size:14px"><td> Class</td> <td width="42%">Name of Book</td> <td width="21%">Author</td>
	    <td width="21%">Year Published</td>
	  </tr>
       <?php
	  
		$num = 1;	
        while($get_subject = mysql_fetch_array($subject_fetch))
	  {
	  ?>
      
   <tr style="font-family:Georgia, 'Times New Roman', Times, serif; font-size:11px; ">
   <td><?php  echo $num; ?></td> 
   <td width="42%"><?php  echo $get_subject['book_name']; ?></td>
   <td width="21%"><?php  echo $get_subject['author1']; ?></td>
   <td width="21%"><?php  echo $get_subject['year']; ?></td>
   
   </tr>        
   <?php
	 	$num++;
	  }
	  ?>
        </table>
                                                
                                                
                                                
                                                
                                               
   
                                        
                                        </tr>
                      </table>
                                
                                
                                
                                  
                               
          </div><!--ends main content -->
                    
                    
        
        			
                    
                    <div id="footer_top"></div>
                    
        
        
        </div>
			
</body>
</html>