<?php
include_once("../connections/connection.php");	
	/// get teachers in the school
	$gt_teach = mysql_query("SELECT concat(title, ' ', lname, ' ', IFNULL(mname, ' '),' ', fname)
							as fulname, staffid, roleid from schoolinfo.staff_tb
							WHERE transfer =0");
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
                                                    		  <td class="ui-corner-top" colspan="2" style="padding:1%;">CLASS TEACHER SYSTEM SETTINGS</td> </tr>
                                                            <tr>
                                                              <td colspan="2" style="color:#09C; font-weight:bold;">Please set class for a teacher</td> </tr>
                                                             <tr>
                                                               <td colspan="2">&nbsp;</td> </tr>
         <form action="" method="post">
       <tr>
         <td width="23%" class="gred">Employee's Name</td> <td width="77%">
         <select name="emp" required = "required">
           <option value=""> -- Select Employee --</option>
           <?php
           while($tch = mysql_fetch_array($gt_teach))
		   {
		   
		   ?>
        
        <option value="<?php echo $tch['staffid']; ?>" > <?php echo $tch['fulname']; ?> </option>
        
           <?php
		   }
		   ?>
           </select></td></tr>
      
         <tr>
         <td class="gred">Class</td> <td><select name="class" >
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
                                                            <tr id='bgg'><td></td> <td><input type='submit' class="ui-corner-all" id='send' name="send"  value='send'/></td> </tr>
                          </form>         
                         
         
         <tr>
         	<td> </td><td>
            <?php
				if(isset($_POST['send']))
				{
					//get form variables
					$staffid = $_POST['emp'];
					$class = $_POST['class'];
					$clf = $_POST['classgt1'];
					
					//get current session 
				$qu_ses = mysql_query("SELECT session from schoolassess.current_session") or die(mysql_error());
				$sess = mysql_fetch_array($qu_ses);
				$gt_sess = $sess['session'];	
				
				// prevent duplication
				$qu_teach = mysql_query("SELECT staffid from schoolinfo.teacher_class 
								WHERE staffid = '$staffid' and session ='$gt_sess'") or die(mysql_error());
								
				if(mysql_num_rows($qu_teach)==1)
				{
					echo "A class has already being asigned to this teacher"; exit;
				}
				else
				{
					// insert into teacher_class table
					$query = mysql_query("insert into schoolinfo.teacher_class
									(staffid, cid, cfid, session)
									values('$staffid','$class', '$clf','$gt_sess')") or 
									die(mysql_error());
					
					echo "user class created successfully";
				}
				}
			
			?>
            
             </td>          
         </tr>                         
                                                    </table>
                                                
                                                
                                                
                                                
                                            
   
                                        
                                  </tr>
                      </table>
                                
                                
                                
                                  
                               
          </div><!--ends main content -->
                    
                    
        
        			
                    
                    <div id="footer_top"></div>
                    
        
        
        </div>
			
</body>
</html>