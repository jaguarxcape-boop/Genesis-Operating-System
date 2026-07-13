<?php
	include_once("../connections/connection.php");	
	
	$studid = $_GET['studid'];
	$level = $_GET['level'];
	
	$result = "SELECT studid,regno, title, lname, mname, fname, doa, dob, t1.sex, t1.class as class, t5.level,
				academic_year, guardian_name, guardian_address, phone, mobile, last_school, roomno, 
				email,home_town, daystatus, t2.nation_name, t3.hname, t4.region, t6.class as cd 
				from schoolinfo.student_tb as t1
				left JOIN schoolinfo.nation as t2 on t2.nationid = t1.nationid
				left JOIN schoolinfo.house_tb as t3 on t3.houseid = t1.houseid
				left JOIN schoolinfo.region as t4 on t4.regionid = t1.regionid
				left JOIN schoolinfo.level as t5 on t5.levelid = t1.levelid
				left JOIN schoolinfo.class as t6 on t6.cid = t1.class
				where t1.studid ='$studid'";
		$query = mysql_query($result);
		$row = mysql_fetch_array($query);
		
	
	
?>

<!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.0 Transitional//EN" "http://www.w3.org/TR/xhtml1/DTD/xhtml1-transitional.dtd">
<html xmlns="http://www.w3.org/1999/xhtml">
<head>
<meta http-equiv="Content-Type" content="text/html; charset=utf-8" />
<title>St Francis' - Student Details</title>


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
                                                    		  <td class="ui-corner-top" colspan="3" style="padding:1%;">ADD STUDENT'S DETAILS</td> </tr>
                                                            <tr>
                                                              <td colspan="3" style="color:#09C; font-weight:bold;">Please enter the admission details of student</td> </tr>
                                                            
      <form name="frm2" action="adm_letter.php" method="post">                                                     
      <tr>
       <td class="gred">Student ID.</td> <td>
       <input type="text" name="regno" size="20" value="<?php echo $row['regno']; ?>" disabled="disabled" id="disabled"/>
       <input type="hidden" name="level" value="<?php  echo $level;?>" />
        <input type="hidden" name="studid" value="<?php  echo $studid;?>" />
       
       
       </td> <td rowspan="4" style="color:#0C6;" align="right"><img src="viewpics.php?id=<?php echo $row['studid'];?>" alt="student picture" 
                height="150" width="150" id="pics"/></td></tr>
          
        <tr>
      <td class="gred"> Title</td>
      	<td>
        <input type="text" name="title" size="7" value="<?php echo $row['title']; ?>" disabled="disabled" id="disabled"/>
        </td>
      </tr>                                                   
        <tr>
           <td class="gred">Surname</td> <td>
             <input type='text' name="surname" size="50" value="<?php  echo $row['lname'];?>" disabled="disabled" id="disabled"/>
           </td> </tr>
       <tr>
     		<td class="gred">First Name</td> <td >
            <input type="text" name="fname" size="50" value="<?php  echo $row['fname'];?>" disabled="disabled" id="disabled"/>
            </td></tr>
    <tr>
      <td class="gred">Other Name(s)</td> <td colspan="2">
      <input type='text' size="50" name="oname" value="<?php  echo $row['mname'];?>" disabled="disabled" id="disabled"/>
      </td></tr>
       
       <tr>
         <td class="gred">Date of Birth</td> <td colspan="2">
          <input type="text" name="dob" value="<?php echo $row['dob']; ?>" disabled="disabled" id="disabled"/>
         </td></tr>
       <tr>
         <td class="gred">Gender</td> <td colspan="2">
         <input type="text" size="10" value="<?php echo $row['sex'];?>" disabled="disabled" id="disabled"/>
         </td></tr>
         
     <tr>
         <td class="gred">Admission Date</td> <td colspan="2">
          <input type="text" name="doa"  value="<?php echo $row['doa'];?>" disabled="disabled" id="disabled"/>
         </td></tr>
         
       <tr><td class="gred">Academic Year</td> <td colspan="2">
      <input type="text" size="15" value="<?php  echo $row['academic_year'];?>" disabled="disabled" id="disabled"/>
      Term
       <input type="text" size="20" value="<?php  ?>" disabled="disabled" id="disabled"/>
       </td></tr>
      
         <tr>
         <td class="gred">Level</td> <td colspan="2">
       <input type="text" name="level" size="30" value="<?php  echo $row['level'];?>" disabled="disabled" id="disabled"/>
        Class 
        <input type="text" name="class" size="30" value="<?php  echo $row['cd'];?>" disabled="disabled" id="disabled"/>
        <input type="hidden" name="class" value="<?php  echo $row['class'];?>" />
         </td></tr>
         
         <tr>
         <td class="gred">Former School</td> <td colspan="2">
          <textarea rows="2" cols="40" name="fschool" disabled="disabled" id="disabled">
          <?php  echo $row['last_school'];?>
          </textarea>
         </td></tr>
         <tr>
         <td style="color:#09C; font-weight:bold;" colspan="3" align="center"> Parent's Information 
         <hr style="color:#2A1FFF" />
         </td>
         </tr>
      <tr>
      <td class="gred"> Guardian Name</td>
      	<td colspan="2">
        <input type="text" name="guardian" size="50" value="<?php  echo $row['guardian_name'];?>" disabled="disabled" id="disabled"/>
        </td>
      </tr>  
       <tr>
      <td class="gred"> Address</td>
      	<td colspan="2">
        <textarea  name="address" cols="40" rows="2" disabled="disabled" id="disabled">
        <?php  echo $row['guardian_address'];?>
        </textarea>
        </td>
      </tr>   <tr>
      <td class="gred"> Phone No.</td>
      	<td colspan="2">
        <input type="text" size="20" name="phone" value="<?php  echo $row['phone'];?>" disabled="disabled" id="disabled"/> 
        Mobile No. 
        <input type="text" name="mobile" size="20" value="<?php  echo $row['mobile'];?>" disabled="disabled" id="disabled"/>
        </td>
      </tr> 
      <tr>
         <td style="color:#09C; font-weight:bold;" colspan="3" align="center"> 
         Additional Information 
         <hr style="color:#2A1FFF" />
         </td>
         </tr>
      <tr>
      	<td class="gred">
        Home Town
        </td>
        <td colspan="2">
        <input type="text" name="town" size="50"  value="<?php  echo $row['home_town']; ?>" disabled="disabled" id="disabled"/> 
        </td>
        </tr>
        <tr>
        <td class="gred">
        Region
        </td>
        <td colspan="2">
        <input  type="text" name="region" value="<?php  echo $row['region'];?>" disabled="disabled" id="disabled" />
        Nationality 
        <input type="text" name ="nation" value="<?php  echo $row['nation_name'];?>" disabled="disabled" id="disabled"/>
        </td>
      </tr>
      <tr> 
      
      	<td class="gred"> Email</td>
        <td colspan="2">
        <input type="text" name="mail" size="50" value="<?php  echo $row['email'];?>" disabled="disabled" id="disabled"/>
        </td>
      </tr>
     
      <tr> 
      	<td class="gred"> Status</td>
        <td colspan="2">
       	<input type="text" name="day" value="<?php  echo $row['daystatus'];?>" disabled="disabled" id="disabled"/>
        </td>
      </tr>
     
      <tr> 
      	<td class="gred"> House</td>
        <td colspan="2">
        <input type="text" name="house" value="<?php  echo $row['hname'];?>" disabled="disabled" id="disabled"/>
        Room No. 
        <input type="text" size="7" name="room"  value="<?php echo $row['roomno'];?>" disabled="disabled" id="disabled"/>
        </td>
      </tr>
        <tr id='bgg'><td></td> <td></td> <td>
        <input type="submit" class="ui-corner-all" id='send' name="send"  value='send'/>
        </td></tr>
                                                          
                 </form>
                                                    </table>
                                                
                                                
                                                
                                              
                                              
                                                
                                                
                                                
                                                
                                                
                                                
                                                
                                                
                                                
</td>
                                                
                                                
                                    
                                        </tr>
                      </table>
                                
                                
                                
                                  
                               
          </div><!--ends main content -->
                    
                    
        
        			
                    
                    <div id="footer_top"></div>
                    
        
        
        </div>
	<?php
	
	mysql_close($schoolcon);
	?>			
</body>
</html>