<?php

	include_once("../connections/connection.php");	
	
	//get current session
	$gt_session = mysql_query("SELECT session, term, year from schoolassess.current_session");
	//get all teachers in the school
	$teacher = mysql_query("SELECT staffid, concat(title, ' ', lname, ' ', 
						 fname, ' ', IFNULL(mname, ' ')) as fulname 
						from schoolinfo.staff_tb 
						WHERE transfer = 0 order by lname, fname");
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
                                                    		  <td class="ui-corner-top" colspan="3" style="padding:1%;">SET SUBJECT TAUGHT BY TEACHERS IN THE TERM</td> </tr>
                                                            <tr>
                                                              <td colspan="3" style="color:#09C; font-weight:bold;">Please select session, class and teacher's name before submiting.</td> </tr>
                                                             <tr>
                                                               <td colspan="3">&nbsp;</td> </tr>
         <form action="add_teacher_role1.php" method="post" >
       <tr>
         <td width="33%" class="gred">Current Session</td> <td colspan="2">
         <select name="session" required = "required">
           <option value=""> -- Session --</option>
           <?php
		   		while($row_sess = mysql_fetch_assoc($gt_session))
				{
					
		   ?>
      <option value="<?php echo $row_sess['session'];  ?>">
	  <?php echo $row_sess['session']; ?> </option>
            <?php
				}
			?>
           </select>
           &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;
           Class
           <select name="class" required = "required">
            <option value=""> --- Select Class ---</option>
        <?php
			
					$classquery= mysql_query("SELECT cid, class from schoolinfo.class
											where cid != '19'
												order by levelid, class");
												
					while($classrow = mysql_fetch_array($classquery))
					{
			?>
            <option value="<?php  echo $classrow['cid']; ?>"> <?php  echo $classrow['class']; ?></option>
            <?php
			
					}
			?>
     </select>
           <span class="gred"> &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;
     Classified Class:
     <select name="classgt1" >
       <option value=""> --- Classified Class ---</option>
       <?php
			
					$classquery= mysql_query("SELECT cfid, clfd from schoolinfo.classified_cls");
												
					while($classrow = mysql_fetch_array($classquery))
					{
			?>
       <option value="<?php  echo $classrow['cfid']; ?>">
         <?php  echo $classrow['clfd']; ?>
         </option>
       <?php
			
					}
			?>
     </select>
           </span></td></tr>
      
         <tr>
         <td class="gred">Name of Teacher</td> <td colspan="2">
        <select name="teacher" required = "required">
        	<option value=""> --- Select Teacher --- </option>
            <?php
				while($row_teach = mysql_fetch_array($teacher))
				{
			?>
        	<option value="<?php echo $row_teach['staffid']; ?>" ><?php echo $row_teach['fulname']; ?> </option>
        		<?php
				}
				?>
        </select>
        </td></tr>
                                                            <tr id='bgg'><td></td> <td width="13%"></td> <td width="54%"><input type='submit' class="ui-corner-all" id='send' name="send"  value='send'/></td></tr>
         </form>                                                 
                                                    </table>
                                                
                                                
                                                
                                                
                                               
   
                                        
                                        </tr>
                      </table>
                                
                                
                                
                                  
                               
          </div><!--ends main content -->
                    
                    
        
        			
                    
                    <div id="footer_top"></div>
                    
        
        
        </div>
			
</body>
</html>