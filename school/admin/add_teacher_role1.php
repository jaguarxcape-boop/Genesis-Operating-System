<?php

	include_once("../connections/connection.php");	
	
	//get form variables
	$class = $_POST['class'];
	$staff_id = $_POST['teacher'];
	$csession = $_POST['session'];
	$clf = $_POST['classgt1'];
	
	//get all teachers in the school
	$teacher = mysql_query("SELECT staffid, concat(title, ' ', fname, ' ', IFNULL(mname, ' '),
						' ', lname) as fulname from schoolinfo.staff_tb 
						WHERE staffid = '$staff_id'");
	$row_teacher = mysql_fetch_array($teacher);
	
	// get class
	$gt_class = mysql_query("SELECT class, levelid, deptid from schoolinfo.class
							WHERE cid = '$class'");
	$row_class = mysql_fetch_assoc($gt_class);
	
	// get subject
	$deptid = $row_class['deptid'];
	$query_subject = mysql_query("SELECT code, id, subject_name from schoolinfo.subject
								where deptid ='$deptid'") or die(mysql_error());
								
	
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
      
         <td colspan="3" style="color:#09C; font-weight:bold;">
			<?php echo $row_teacher['fulname'] . " ===>> ". $row_class['class']; ?>
            </td> </tr>
                                                             <tr>
                                                               <td colspan="3">&nbsp;</td> </tr>
         <form action="" method="post">
       <tr>
         <td width="33%" class="gred">Subject</td> <td colspan="2">
         <input type="hidden" name="class" value="<?php echo $class; ?>" />
         <input type="hidden" name="teacher" value="<?php echo $staff_id;  ?>" />
         <input type="hidden" name="session" value="<?php echo $csession; ?>" />
         <input type="hidden" name="classgt1" value="<?php echo $clf; ?>" />
         <select name="subject" required = "required">
           <option value=""> -- Select subject --</option>
           <?php
		   		while($row_subject = mysql_fetch_assoc($query_subject))
				{
					
		   ?>
      <option value="<?php echo $row_subject['code'];  ?>">
	  <?php echo $row_subject['subject_name']; ?> </option>
            <?php
				}
			?>
           </select>
           &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;
         <input type='submit' class="ui-corner-all" id='send' name="add"  value='send'/></td></tr>
                                                            <tr id='bgg'><td></td> <td width="13%"></td> <td width="54%">&nbsp;</td></tr>
      </form>
      
      
      <?php
	  if(isset($_POST['add']))
	  {
		 $stf_session = $_POST['session'];
		 $stf_teacher = $_POST['teacher'];
		 $stf_class = $_POST['class'];
		 $stf_subject = $_POST['subject'];
		  $stf_clf = $_POST['classgt1'];
		 
	 $query_check = mysql_query("SELECT staffid, session, cid, code, grp from
			schoolinfo.teacher_subject
			WHERE staffid = '$stf_teacher' and session ='$stf_session' and 
			cid = '$stf_class' and code = '$stf_subject' and grp = '0' and cfid = '$stf_clf'") or die(mysql_error());
	
		if(mysql_num_rows($query_check) == 1)
		{
			echo $stf_subject." has already been set for this teacher for this section"; exit;
		}
		else
		{
			//insert into teacher_subject table
		$insert_subject = mysql_query("insert into schoolinfo.teacher_subject
							(session, staffid, cid,code,grp, cfid)
							values('$stf_session','$stf_teacher','$stf_class',
							'$stf_subject','0', '$stf_clf')") or die(mysql_error());
		}
		
		//echo all subject inserted
	
	  }
	  ?>
	  <tr style="color:#FFF; background-color:#666; font-size:14px"><td> Class</td> <td width="13%">Code</td> <td width="54%">Subject Name</td></tr>
       <?php
	   // fetch all subject assigned that session
	$subject_fetch = mysql_query("SELECT t1.session, t1.cid, t1.code, t2.class, t3.subject_name
				from schoolinfo.teacher_subject as t1
				left JOIN schoolinfo.class as t2 on t2.cid = t1.cid
				left JOIN schoolinfo.subject as t3 on t3.code = t1.code
				WHERE t1.staffid = '$staff_id' and t1.session ='$csession'") or die(mysql_error());
				
        while($get_subject = mysql_fetch_array($subject_fetch))
	  {
	  ?>
      
   <tr >
   <td><?php  echo $get_subject['class']; ?></td> 
   <td width="13%"><?php  echo $get_subject['code']; ?></td>
   <td width="54%"><?php  echo $get_subject['subject_name']; ?></td>
   
   </tr>        
   <?php
	 
	  }
	  ?>
        <tr>
                                              
                                                    </table>
                                                
                                                
                                                
                                                
                                               
   
                                        
                                        </tr>
                      </table>
                                
                                
                                
                                  
                               
          </div><!--ends main content -->
                    
                    
        
        			
                    
                    <div id="footer_top"></div>
                    
        
        
        </div>
			
</body>
</html>